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

  // Generate page numbers with ellipsis for large page sets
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
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3.5 pb-1 border-t border-blue-400/15 text-xs text-slate-400 select-none",
        className
      )}
    >
      {/* Left side: Range stats */}
      <div className="flex items-center gap-1.5 font-mono">
        <span>Showing</span>
        <strong className="text-white font-semibold">{startItem}</strong>
        <span>to</span>
        <strong className="text-white font-semibold">{endItem}</strong>
        <span>of</span>
        <strong className="text-white font-semibold">{totalItems}</strong>
        <span className="capitalize">{itemLabel}</span>
        <span className="text-[10px] text-slate-500 ml-1 font-sans">({pageSize} / page)</span>
      </div>

      {/* Right side: Page navigation */}
      <div className="flex flex-wrap items-center justify-center gap-1 self-center sm:self-auto">
        {/* Previous Button */}
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="v32-btn-secondary p-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] text-slate-300 hover:text-white hover:bg-white/[0.12] hover:border-orange-500/35 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          title="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Page Buttons */}
        <div className="flex items-center gap-1">
          {getPageNumbers().map((page, idx) => {
            if (page === '...') {
              return (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2 py-1 text-slate-500 font-mono text-xs cursor-default"
                >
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
                  "min-w-7 h-7 px-2 rounded-xl text-xs font-mono font-medium transition-all cursor-pointer flex items-center justify-center",
                  isActive
                    ? "bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white font-bold shadow-[0_4px_14px_rgba(234,88,12,0.38)] keep-white"
                    : "v32-btn-secondary bg-white/[0.05] border border-white/[0.12] text-slate-400 hover:text-white hover:bg-white/[0.12]"
                )}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        {/* Next Button */}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="v32-btn-secondary p-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] text-slate-300 hover:text-white hover:bg-white/[0.12] hover:border-orange-500/35 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          title="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
