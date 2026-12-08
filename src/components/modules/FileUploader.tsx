'use client';

import React, { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, X, File as FileIcon, CheckCircle2, AlertCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { uploadProjectFile } from '@/lib/supabase/storage';
import { registerFileAction } from '@/actions/file.actions';
import { useToast } from '@/hooks/use-toast';
import { useUploadStore } from '@/store/useUploadStore';


interface FileUploaderProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function FileUploader({ projectId, open, onOpenChange }: FileUploaderProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState<'quotation' | 'receipt' | 'requirements' | 'prototype' | 'survey_data' | 'final_file'>('requirements');
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [status, setStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const { startUpload, updateProgress, completeUpload, failUpload } = useUploadStore();

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const droppedFiles = Array.from(e.dataTransfer.files || []);
    if (droppedFiles.length > 0) {
      setFiles((prev) => [...prev, ...droppedFiles]);
    }
  }, []);

  const onFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length > 0) {
      setFiles((prev) => [...prev, ...selectedFiles]);
    }
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (files.length === 0) return;

    setIsUploading(true);
    setStatus('uploading');
    setProgress(5);
    setUploadProgressText(`Uploading 1 of ${files.length}...`);

    try {
      const total = files.length;
      for (let i = 0; i < total; i++) {
        const file = files[i];
        setUploadProgressText(`Uploading ${i + 1} of ${total}: ${file.name}`);
        const uploadId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15);
        
        startUpload(uploadId, file.name);
        updateProgress(uploadId, 20);

        const uploadResult = await uploadProjectFile(file, projectId);
        updateProgress(uploadId, 70);

        const registerResult = await registerFileAction({
          project_id: projectId,
          category,
          file_name: uploadResult.fileName,
          file_url: uploadResult.publicUrl,
          mime_type: uploadResult.mimeType,
          file_size: uploadResult.fileSize,
          storage_bucket: 'project-assets',
        });

        if (!registerResult.success) {
          throw new Error(registerResult.error || `Failed to register "${file.name}"`);
        }

        updateProgress(uploadId, 100);
        completeUpload(uploadId);
        setProgress(Math.round(((i + 1) / total) * 100));
      }

      setStatus('success');
      toast({
        title: "Resources uploaded successfully",
        description: files.length === 1 
          ? `${files[0].name} is now available in project assets.`
          : `${files.length} files are now available in project assets.`,
        variant: "success"
      });

      setTimeout(() => {
        onOpenChange(false);
        setFiles([]);
        setStatus('idle');
        setProgress(0);
        setUploadProgressText('');
        router.refresh();
      }, 1000);

    } catch (error: any) {
      console.error('Upload failed:', error);
      setStatus('error');
      setErrorMessage(error.message || 'Failed to upload files.');
      toast({
        title: "Upload Interrupted",
        description: error.message || "Failed to synchronize files with storage network.",
        variant: "error"
      });
    } finally {
      setIsUploading(false);
    }
  };

  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Upload Project Files</DialogTitle>
        </DialogHeader>

        <div className="p-6 space-y-6">
          {/* Category Selector */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">File Category</label>
            <select 
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              disabled={isUploading}
            >
              <option value="requirements">Project Requirements</option>
              <option value="quotation">Quotation</option>
              <option value="survey_data">Survey Data</option>
              <option value="prototype">Prototype</option>
              <option value="receipt">Receipt</option>
              <option value="final_file">Final Deliverable</option>
            </select>
          </div>

          {/* Drag and Drop Zone / Selected Files */}
          {files.length === 0 ? (
            <div 
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
              className="border-2 border-dashed border-white/10 rounded-2xl p-10 flex flex-col items-center justify-center gap-3 hover:bg-white/5 transition-all cursor-pointer relative"
              onClick={() => document.getElementById('file-input')?.click()}
            >
              <input 
                id="file-input"
                type="file" 
                multiple
                className="hidden" 
                accept=".pdf,image/*,.csv,text/csv,.kml,.dwg"
                onChange={onFileSelect}
              />
              <div className="p-4 bg-indigo-500/10 rounded-full text-indigo-500">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium">Drag & drop or click to upload</p>
              <p className="text-xs text-gray-500 text-center">Support for Blueprints, PDF, Images, CSV, KML, and DWG (Multiple files supported)</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-gray-400 px-1">
                <span>{files.length} {files.length === 1 ? 'file' : 'files'} selected ({(totalBytes / 1024).toFixed(1)} KB)</span>
                {!isUploading && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => document.getElementById('file-input')?.click()}
                      className="text-indigo-400 hover:text-indigo-300 font-medium"
                    >
                      + Add more
                    </button>
                    <span className="text-gray-600">|</span>
                    <button
                      type="button"
                      onClick={() => setFiles([])}
                      className="text-red-400 hover:text-red-300 font-medium"
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>
              <div className="max-h-52 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {files.map((fileItem, idx) => (
                  <div key={`${fileItem.name}-${idx}`} className="glass-card p-3 border-white/10 flex items-center justify-between animate-in zoom-in-95 duration-200">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 bg-white/5 rounded-lg shrink-0">
                        <FileIcon className="w-4 h-4 text-gray-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate max-w-[220px]">{fileItem.name}</p>
                        <p className="text-xs text-gray-500">{(fileItem.size / 1024).toFixed(2)} KB</p>
                      </div>
                    </div>
                    {!isUploading && (
                      <button 
                        type="button" 
                        onClick={() => removeFile(idx)} 
                        className="p-1 hover:bg-white/10 rounded-full transition-all text-gray-500 hover:text-gray-300"
                        title="Remove file"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <input 
                id="file-input"
                type="file" 
                multiple
                className="hidden" 
                accept=".pdf,image/*,.csv,text/csv,.kml,.dwg"
                onChange={onFileSelect}
              />
            </div>
          )}

          {/* Progress / Status */}
          {status === 'uploading' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-400 truncate max-w-[280px]">{uploadProgressText || 'Uploading to project-assets...'}</span>
                <span className="nums font-bold text-indigo-400">{progress}%</span>
              </div>
              <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-indigo-500 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {status === 'success' && (
            <div className="flex items-center justify-center gap-2 text-green-500 py-2 animate-in fade-in slide-in-from-bottom-2">
              <CheckCircle2 className="w-5 h-5" />
              <span className="text-sm font-medium">All Files Uploaded Successfully!</span>
            </div>
          )}

          {status === 'error' && (
            <div className="flex items-center gap-2 text-red-500 bg-red-500/10 p-3 rounded-xl animate-in shake duration-300">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span className="text-xs font-medium">{errorMessage}</span>
            </div>
          )}

          {/* Action Button */}
          <button
            onClick={handleUpload}
            disabled={files.length === 0 || isUploading || status === 'success'}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-lg shadow-indigo-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-0.5 active:translate-y-0"
          >
            {isUploading 
              ? 'Uploading...' 
              : status === 'success' 
                ? 'Finished' 
                : files.length > 0 
                  ? `Start Upload (${files.length} ${files.length === 1 ? 'file' : 'files'})` 
                  : 'Select Files to Upload'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
