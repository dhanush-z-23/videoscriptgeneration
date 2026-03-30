'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Product } from '@/types';
import { formatDate } from '@/lib/utils';

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [inputValue, setInputValue] = useState('');
  const [creating, setCreating] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [productUrl, setProductUrl] = useState('');
  const [productImages, setProductImages] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    fetchProducts();
  }, []);

  async function fetchProducts() {
    try {
      const res = await fetch('/api/products');
      const data = await res.json();
      setProducts(data.products);
    } catch (error) {
      console.error('Failed to fetch products:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate() {
    if (!inputValue.trim()) return;
    setCreating(true);

    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: inputValue.trim(),
          product_url: productUrl.trim() || null,
          context: null,
        }),
      });
      const data = await res.json();

      if (productImages.length > 0 && data.product) {
        const formData = new FormData();
        formData.append('product_id', data.product.id);
        productImages.forEach(file => formData.append('images', file));
        await fetch('/api/images/upload', { method: 'POST', body: formData });
      }

      router.push(`/product/${data.product.id}`);
    } catch (error) {
      console.error('Failed to create product:', error);
    } finally {
      setCreating(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) {
      setProductImages(Array.from(e.target.files));
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (inputValue.trim()) {
        if (showNewForm) {
          handleCreate();
        } else {
          setShowNewForm(true);
        }
      }
    }
  }

  async function handleDelete(e: React.MouseEvent, productId: string) {
    e.stopPropagation();
    if (!confirm('Delete this product and all its data?')) return;
    await fetch(`/api/products/${productId}`, { method: 'DELETE' });
    setProducts(prev => prev.filter(p => p.id !== productId));
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--border-color)] px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] flex items-center justify-center">
              <span className="text-[var(--bg-primary)] font-bold text-sm">A</span>
            </div>
            <h1 className="text-lg font-semibold">AdCraft</h1>
          </div>
          <span className="text-sm text-[var(--text-muted)]">Script & Moodboard Generator</span>
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center max-w-3xl mx-auto w-full px-6">
          {!showNewForm ? (
            <>
              <h2 className="text-3xl font-semibold mb-2 text-center">Create ad scripts & moodboards</h2>
              <p className="text-[var(--text-secondary)] mb-8 text-center">
                Enter your product name to get started with AI-generated scripts and visuals
              </p>

              <div className="w-full relative">
                <input
                  type="text"
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Enter your product name..."
                  className="w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl px-5 py-4 text-base chat-input placeholder:text-[var(--text-muted)]"
                  autoFocus
                />
                <button
                  onClick={() => inputValue.trim() && setShowNewForm(true)}
                  disabled={!inputValue.trim()}
                  className="absolute right-3 top-1/2 -translate-y-1/2 btn-primary px-4 py-2 rounded-xl text-sm disabled:opacity-30"
                >
                  Continue
                </button>
              </div>
            </>
          ) : (
            <div className="w-full animate-slide-up">
              <button
                onClick={() => setShowNewForm(false)}
                className="btn-ghost px-3 py-1.5 rounded-lg text-sm mb-6 flex items-center gap-1"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                Back
              </button>

              <h2 className="text-2xl font-semibold mb-6">New Product: {inputValue}</h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-2">Product URL (optional)</label>
                  <input
                    type="url"
                    value={productUrl}
                    onChange={e => setProductUrl(e.target.value)}
                    placeholder="https://example.com/product"
                    className="w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl px-4 py-3 text-sm chat-input placeholder:text-[var(--text-muted)]"
                  />
                </div>

                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-2">Product Images (optional)</label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full bg-[var(--bg-secondary)] border border-dashed border-[var(--border-color)] rounded-xl px-4 py-8 text-center cursor-pointer hover:border-[var(--border-hover)] transition-colors"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    {productImages.length > 0 ? (
                      <div className="flex flex-wrap gap-2 justify-center">
                        {productImages.map((file, i) => (
                          <div key={i} className="flex items-center gap-2 bg-[var(--bg-tertiary)] rounded-lg px-3 py-1.5 text-sm">
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="1" y="1" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.2"/><circle cx="5" cy="5.5" r="1.5" stroke="currentColor" strokeWidth="1"/><path d="M1 10L4.5 7L7 9L10 6L13 9" stroke="currentColor" strokeWidth="1"/></svg>
                            {file.name}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[var(--text-muted)]">
                        <svg className="mx-auto mb-2" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
                        Click to upload product images
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={handleCreate}
                  disabled={creating}
                  className="w-full btn-primary py-3 rounded-xl text-base mt-2"
                >
                  {creating ? 'Creating...' : 'Start Generating'}
                </button>
              </div>
            </div>
          )}
        </div>

        {products.length > 0 && (
          <div className="border-t border-[var(--border-color)] px-6 py-8">
            <div className="max-w-6xl mx-auto">
              <h3 className="text-sm font-medium text-[var(--text-secondary)] mb-4 uppercase tracking-wider">Recent Products</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {products.map(product => (
                  <button
                    key={product.id}
                    onClick={() => router.push(`/product/${product.id}`)}
                    className="text-left bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-4 card-hover group relative"
                  >
                    <button
                      onClick={(e) => handleDelete(e, product.id)}
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-[var(--bg-tertiary)]"
                      title="Delete product"
                    >
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2 4H12M5 4V2H9V4M5 6V11M9 6V11M3 4V12.5C3 12.7761 3.22386 13 3.5 13H10.5C10.7761 13 11 12.7761 11 12.5V4" stroke="var(--text-muted)" strokeWidth="1.2" strokeLinecap="round"/></svg>
                    </button>
                    {product.thumbnail_path ? (
                      <div className="w-full h-32 rounded-lg mb-3 overflow-hidden bg-[var(--bg-tertiary)]">
                        <img
                          src={product.thumbnail_path}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-full h-32 rounded-lg mb-3 bg-[var(--bg-tertiary)] flex items-center justify-center">
                        <span className="text-2xl text-[var(--text-muted)]">
                          {product.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                    <h4 className="font-medium truncate group-hover:text-[var(--accent)] transition-colors">
                      {product.name}
                    </h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      {formatDate(product.created_at)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {loading && (
          <div className="px-6 py-8">
            <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-4">
                  <div className="w-full h-32 rounded-lg mb-3 skeleton" />
                  <div className="h-4 w-2/3 rounded skeleton" />
                  <div className="h-3 w-1/3 rounded skeleton mt-2" />
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
