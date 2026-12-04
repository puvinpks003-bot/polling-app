import { useEffect, useMemo, useState } from 'react';
import {
  PollLikeInput,
  buildOptionFallbackMap,
  getPollThemeMeta,
  resolveBatchOptionImages,
} from '../lib/movieTheme';

export function usePollOptionImages(pollLike: PollLikeInput | null | undefined, debounceMs = 0) {
  const title = pollLike?.title || '';
  const description = pollLike?.description || '';
  const categoryName = pollLike?.category_name || '';
  const coverImage = pollLike?.cover_image || null;
  const votingType = pollLike?.voting_type || 'single_choice';
  const optionsJson = JSON.stringify(
    (pollLike?.options || []).map((o, idx) => ({ id: o.id ?? idx, text: o.text || '' }))
  );

  const normalizedOptions = useMemo<{ id: number; text: string }[]>(
    () => JSON.parse(optionsJson),
    [optionsJson]
  );

  const themeMeta = useMemo(
    () =>
      getPollThemeMeta({
        title,
        description,
        category_name: categoryName,
        cover_image: coverImage,
        voting_type: votingType,
        options: normalizedOptions,
      }),
    [title, description, categoryName, coverImage, votingType, normalizedOptions]
  );

  const fallbackMap = useMemo(
    () => buildOptionFallbackMap(themeMeta.theme, normalizedOptions),
    [themeMeta.theme, normalizedOptions]
  );

  const [liveMap, setLiveMap] = useState<Record<string, string>>({});
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!normalizedOptions.length || votingType === 'rating') {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      const texts = normalizedOptions.map((o) => o.text.trim()).filter(Boolean);
      resolveBatchOptionImages(texts, themeMeta.theme, title, description).then((resolvedByText) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        normalizedOptions.forEach((opt, idx) => {
          const key = String(opt.id ?? idx);
          const url = resolvedByText[opt.text.trim()];
          if (url) next[key] = url;
        });
        setLiveMap(next);
        setFailedMap({});
      });
    }, debounceMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [themeMeta.theme, title, description, normalizedOptions, votingType, debounceMs]);

  const getOptionImage = (optionIdOrIndex: number | string): string => {
    const key = String(optionIdOrIndex);
    if (!failedMap[key] && liveMap[key]) {
      return liveMap[key];
    }
    return fallbackMap[key] || '';
  };

  const markImageFailed = (optionIdOrIndex: number | string) => {
    const key = String(optionIdOrIndex);
    setFailedMap((prev) => ({ ...prev, [key]: true }));
  };

  return {
    themeMeta,
    getOptionImage,
    markImageFailed,
  };
}
