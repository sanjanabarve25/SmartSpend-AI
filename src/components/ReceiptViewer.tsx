import React, { useState } from 'react';
import { FileText, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { ReceiptAsset } from '../types';
import { PRESET_SAMPLE_RECEIPTS } from '../data/mockData';

interface ReceiptViewerProps {
  receipt?: ReceiptAsset;
  compact?: boolean;
}

export const ReceiptViewer: React.FC<ReceiptViewerProps> = ({ receipt, compact = false }) => {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [imgError, setImgError] = useState(false);

  if (!receipt) {
    return (
      <div className="flex flex-col items-center justify-center h-64 bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-6 text-center">
        <FileText className="w-8 h-8 text-slate-400 mb-2" />
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No Receipt Attached</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Manual expense entry without uploaded document
        </p>
      </div>
    );
  }

  const sample = receipt.sampleKey
    ? PRESET_SAMPLE_RECEIPTS.find((s) => s.id === receipt.sampleKey)
    : undefined;

  const handleZoomIn = () => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(1))));
  const handleZoomOut = () => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(1))));
  const handleRotate = () => setRotation((r) => (r + 90) % 360);
  const handleReset = () => {
    setZoom(1);
    setRotation(0);
  };

  return (
    <div className="flex flex-col border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700">
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-[180px]" title={receipt.fileName}>
          {receipt.fileName}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out receipt"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 min-w-[40px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in receipt"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRotate}
            aria-label="Rotate receipt 90 degrees"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset receipt view"
            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div
        className={`overflow-auto flex items-center justify-center p-4 bg-slate-100 dark:bg-slate-800 ${
          compact ? 'min-h-[260px] max-h-[340px]' : 'min-h-[380px] max-h-[520px]'
        }`}
      >
        <div
          className="transition-transform duration-150 origin-center"
          style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
        >
          {receipt.fileType === 'image' && receipt.previewDataUrl && !imgError ? (
            <img
              src={receipt.previewDataUrl}
              alt={`Receipt ${receipt.fileName}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="max-w-[300px] max-h-[420px] rounded border border-slate-300 bg-white shadow-sm object-contain"
            />
          ) : sample ? (
            <div className="w-[290px] bg-white border border-slate-300 shadow-sm p-5 font-mono text-xs text-slate-800">
              <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
                <p className="text-sm font-semibold tracking-tight text-slate-900">
                  {sample.extracted.merchant.toUpperCase()}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  GSTIN: 29AABCS1429B1Z5 · Bengaluru, IN
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tax Invoice #INV-{sample.id === 'abc_restaurant' ? '4821' : sample.id === 'quickcab' ? '9014' : '3317'}
                </p>
              </div>

              <div className="flex justify-between text-[11px] text-slate-600 mb-3">
                <span>Date:</span>
                <span className={sample.blurPreview ? 'blur-[1.6px] select-none font-semibold' : ''}>
                  {sample.extracted.date}
                </span>
              </div>

              <div className="border-t border-b border-dashed border-slate-300 py-2.5 space-y-1.5">
                {sample.extracted.lineItems.map((item) => (
                  <div key={item.id} className="flex justify-between gap-2 text-[11px]">
                    <span className="truncate">
                      {item.description} ({item.quantity})
                    </span>
                    <span className="shrink-0 tabular-nums">
                      ₹{item.total.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 space-y-1">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Tax Included</span>
                  <span className="tabular-nums">₹{sample.extracted.taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-slate-900 pt-1 border-t border-slate-200">
                  <span>TOTAL</span>
                  <span
                    className={`tabular-nums ${
                      sample.blurPreview ? 'blur-[2px] text-slate-700' : ''
                    }`}
                  >
                    ₹{sample.extracted.totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              {sample.blurPreview && (
                <p className="mt-3 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 text-center font-sans">
                  Thermal fade / motion blur detected in scan
                </p>
              )}
            </div>
          ) : (
            <div className="w-[280px] bg-white border border-slate-300 shadow-sm p-6 text-center">
              <FileText className="w-10 h-10 text-indigo-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900 break-all">{receipt.fileName}</p>
              <p className="text-xs text-slate-500 mt-1">
                PDF Document · {(receipt.fileSizeBytes / 1024).toFixed(1)} KB
              </p>
              <p className="text-xs text-slate-500 mt-3 border-t border-slate-200 pt-3">
                OCR layer extracted and linked to structured claim fields.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
