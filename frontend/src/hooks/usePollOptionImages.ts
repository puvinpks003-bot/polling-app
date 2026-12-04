import { useEffect, useMemo, useState } from 'react';
import {
  PollContentTheme,
  PollLikeInput,
  buildOptionFallbackMap,
  getPollThemeMeta,
  resolveBatchOptionImages,
} from '../lib/movieTheme';

export function usePollOptionImages(pollLike: PollLikeInput | null | undefined, debounceMs = 0) {
  const title = pollLike?.title || '';
  const description = pollLike?.description || '';
  const categoryName = pollLike?.category_name || '';
  const selectionMode = pollLike?.selection_mode || null;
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
        selection_mode: selectionMode,
        cover_image: coverImage,
        voting_type: votingType,
        options: normalizedOptions,
      }),
    [title, description, categoryName, selectionMode, coverImage, votingType, normalizedOptions]
  );

  const fallbackMap = useMemo(
    () => buildOptionFallbackMap(themeMeta.theme, normalizedOptions),
    [themeMeta.theme, normalizedOptions]
  );

  const [liveState, setLiveState] = useState<{
    theme: PollContentTheme | null;
    map: Record<string, string>;
  }>({ theme: null, map: {} });
  const [failedState, setFailedState] = useState<{
    theme: PollContentTheme | null;
    map: Record<string, boolean>;
  }>({ theme: null, map: {} });

  useEffect(() => {
    // Only Cinema/Movie Edition ("Movie Selection") fetches movie posters from websites.
    // Theater, Hotel, and Confirmation polls resolve instantaneously from stored/generated visuals.
    if (!normalizedOptions.length || votingType === 'rating' || themeMeta.theme !== 'movie') {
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
        setLiveState({ theme: themeMeta.theme, map: next });
        setFailedState({ theme: themeMeta.theme, map: {} });
      });
    }, debounceMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [themeMeta.theme, title, description, normalizedOptions, votingType, debounceMs]);

  const getOptionImage = (optionIdOrIndex: number | string): string => {
    const key = String(optionIdOrIndex);
    const hasLiveMoviePoster =
      themeMeta.theme === 'movie' &&
      liveState.theme === 'movie' &&
      !(failedState.theme === 'movie' && failedState.map[key]) &&
      liveState.map[key];

    if (hasLiveMoviePoster) {
      return liveState.map[key];
    }
    return fallbackMap[key] || '';
  };

  const markImageFailed = (optionIdOrIndex: number | string) => {
    const key = String(optionIdOrIndex);
    setFailedState((prev) => ({
      theme: themeMeta.theme,
      map: {
        ...(prev.theme === themeMeta.theme ? prev.map : {}),
        [key]: true,
      },
    }));
  };

  return {
    themeMeta,
    getOptionImage,
    markImageFailed,
  };
}
