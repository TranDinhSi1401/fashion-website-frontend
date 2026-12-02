import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export default function ManagementPagination({ currentPage, totalPages, totalElements, pageSize, loading, onPageChange, onPageSizeChange, itemLabel }: {
  currentPage: number;
  totalPages: number;
  totalElements: number;
  pageSize: number;
  loading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  itemLabel: string;
}) {
  const pages = Math.max(1, totalPages);
  const numbers = Array.from({ length: pages }, (_, index) => index + 1)
    .filter(page => page === 1 || page === pages || Math.abs(page - currentPage) <= 1);
  const button = 'p-1.5 text-xs font-bold border border-line-light rounded-sm transition-colors hover:bg-surface disabled:opacity-30 disabled:cursor-not-allowed text-content-primary';
  return <nav className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-5 p-4 bg-surface-body border border-line-light rounded-sm shadow-xs" aria-label="Phân trang">
    <div className="text-xs text-content-secondary">
      Hiển thị <strong className="text-content-primary">{totalElements ? (currentPage - 1) * pageSize + 1 : 0} - {Math.min(currentPage * pageSize, totalElements)}</strong> trên tổng số <strong className="text-content-primary">{totalElements}</strong> {itemLabel}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-1.5 text-xs text-content-muted">Số dòng:
        <select aria-label="Số dòng mỗi trang" value={pageSize} onChange={event => onPageSizeChange(Number(event.target.value))} className="bg-surface border border-line-light rounded-sm text-xs font-semibold px-2 py-1 text-content-primary cursor-pointer">
          {[10, 20, 50].map(size => <option key={size} value={size}>{size} / trang</option>)}
        </select>
      </label>
      <div className="flex items-center gap-1">
        <button type="button" className={button} aria-label="Trang đầu" title="Trang đầu" disabled={loading || currentPage <= 1} onClick={() => onPageChange(1)}><ChevronsLeft size={16} /></button>
        <button type="button" className={button} aria-label="Trang trước" title="Trang trước" disabled={loading || currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}><ChevronLeft size={16} /></button>
        {numbers.map((page, index) => <span key={page} className="flex items-center">{index > 0 && page - numbers[index - 1] > 1 && <span className="px-1.5 text-xs text-content-muted">…</span>}<button type="button" aria-label={'Trang ' + page} aria-current={page === currentPage ? 'page' : undefined} disabled={loading} onClick={() => onPageChange(page)} className={'min-w-[30px] h-7 px-2 text-xs font-bold border transition-colors rounded-sm ' + (page === currentPage ? 'bg-primary text-content-inverse border-primary shadow-xs' : 'border-line-light text-content-primary hover:bg-surface')}>{page}</button></span>)}
        <button type="button" className={button} aria-label="Trang sau" title="Trang sau" disabled={loading || currentPage >= pages} onClick={() => onPageChange(currentPage + 1)}><ChevronRight size={16} /></button>
        <button type="button" className={button} aria-label="Trang cuối" title="Trang cuối" disabled={loading || currentPage >= pages} onClick={() => onPageChange(pages)}><ChevronsRight size={16} /></button>
      </div>
    </div>
  </nav>;
}
