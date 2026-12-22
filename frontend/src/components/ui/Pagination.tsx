import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from './index';

export interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
  itemLabel?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalItems,
  pageSize = 10,
  onPageChange,
  className,
  itemLabel = 'records',
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  if (totalItems <= 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, currentPage * pageSize);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 4) {
        pages.push(1, 2, 3, 4, 5, '...', totalPages);
      } else if (currentPage >= totalPages - 3) {
        pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
      }
    }
    return pages;
  };

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3.5 pb-1 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12 text-xs text-[#546d64] dark:text-[#8eb0a5] select-none',
        className
      )}
    >
      <div className="flex items-center gap-1.5 font-mono">
        <span>Showing</span>
        <strong className="text-[#0b241e] dark:text-white font-semibold">{startItem}</strong>
        <span>to</span>
        <strong className="text-[#0b241e] dark:text-white font-semibold">{endItem}</strong>
        <span>of</span>
        <strong className="text-[#0b241e] dark:text-white font-semibold">{totalItems}</strong>
        <span className="capitalize">{itemLabel}</span>
        <span className="text-[10px] text-[#748d84] dark:text-[#6c8e82] ml-1 font-sans">({pageSize} / page)</span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1 self-center sm:self-auto">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="p-1.5 rounded-xl border border-[#0b241e]/12 dark:border-[#b8fee6]/15 bg-white/80 dark:bg-[#0c241d] text-[#3a544b] dark:text-[#a8c7bc] hover:text-[#0b241e] dark:hover:text-white hover:bg-white dark:hover:bg-[#14352b] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          title="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1">
          {getPageNumbers().map((page, idx) => {
            if (page === '...') {
              return (
                <span key={`ellipsis-${idx}`} className="px-2 py-1 text-[#789088] font-mono text-xs cursor-default">
                  …
                </span>
              );
            }

            const pageNum = Number(page);
            const isActive = pageNum === currentPage;

            return (
              <button
                key={`page-${pageNum}`}
                type="button"
                onClick={() => onPageChange(pageNum)}
                className={cn(
                  'min-w-7 h-7 px-2 rounded-xl text-xs font-mono font-medium transition-all cursor-pointer flex items-center justify-center',
                  isActive
                    ? 'bg-[#0e3229] text-[#b8fee6] dark:bg-[#b8fee6] dark:text-[#07201a] font-bold shadow-sm'
                    : 'bg-white/75 dark:bg-[#0b221c] border border-[#0b241e]/10 dark:border-[#b8fee6]/14 text-[#49625a] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white'
                )}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="p-1.5 rounded-xl border border-[#0b241e]/12 dark:border-[#b8fee6]/15 bg-white/80 dark:bg-[#0c241d] text-[#3a544b] dark:text-[#a8c7bc] hover:text-[#0b241e] dark:hover:text-white hover:bg-white dark:hover:bg-[#14352b] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          title="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
