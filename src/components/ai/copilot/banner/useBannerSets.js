import { useCallback, useEffect, useRef, useState } from 'react';
import { appendSet, restoreSets } from './bannerHistory.js';
import { extractBannerImages } from './bannerState.js';

export function useBannerSets(api, saved, initialImageId) {
  const [sets, update] = useState(() => restoreSets(saved));
  const [selected, select] = useState(null);
  const [view, show] = useState({});
  const initial = useRef(saved?.selected && !sets.selected ? '' : initialImageId);
  const cache = useRef(new Map());
  const [restoring, setRestoring] = useState(!!sets.selected && !!initialImageId);
  const [busy, setBusy] = useState(false);
  const append = useCallback(generation => {
    cache.current.set(generation.id, generation);
    update(prev => appendSet(prev, generation));
  }, []);
  const reset = () => {
    cache.current.clear();
    setRestoring(false);
    initial.current = '';
    update(prev => ({ ...prev, versions: [], active: '', selected: '' }));
    show({});
    select(null);
  };
  const choose = useCallback((generation, image) => {
    initial.current = image.imageId;
    select({ generation, image: { ...image, objectUrl: undefined } });
    update(prev => ({ ...prev, selected: generation.id }));
  }, []);

  // The selection belongs to its generation, even if another set is being viewed.
  useEffect(() => {
    if (!sets.selected || selected || !initial.current) return;
    let live = true;
    async function restore() {
      try {
        const gen = await api.getGeneration(sets.selected);
        const meta = extractBannerImages(gen).images.find(x => x.imageId === initial.current);
        if (!meta) throw new Error();
        const blob = await api.fetchGenerationImage(meta.url);
        if (live) choose(gen, { ...meta, blob });
      } catch {
        if (live) {
          initial.current = '';
          update(prev => ({ ...prev, selected: '' }));
        }
      } finally {
        if (live) setRestoring(false);
      }
    }
    restore();
    return () => { live = false; };
  }, [api, choose, sets.selected, selected]);

  const active = sets.active;
  useEffect(() => {
    if (!active) return;
    let live = true;
    const urls = [];
    let timer;
    async function review(attempt) {
      if (!live || attempt > 10) return;
      try {
        const fresh = await api.getGeneration(active);
        if (!live) return;
        if (fresh.artifact?.reviewStatus !== 'PENDING') {
          cache.current.set(active, fresh);
          show(prev => ({ ...prev, generation: fresh }));
          return;
        }
      } catch { /* A review outage must not discard images. */ }
      timer = setTimeout(() => review(attempt + 1), 3000);
    }
    async function load() {
      show({ id: active, loading: true });
      try {
        const generation = cache.current.get(active) || await api.getGeneration(active);
        if (!live) return;
        const metas = extractBannerImages(generation).images.slice(0, 4);
        if (generation.type !== 'BANNER' || !metas.length ||
            Date.parse(generation.expiresAt) <= Date.now()) throw new Error();
        cache.current.set(active, generation);
        const results = await Promise.allSettled(metas.map(async meta => {
          const blob = await api.fetchGenerationImage(meta.url);
          if (!live) return;
          const objectUrl = URL.createObjectURL(blob);
          urls.push(objectUrl);
          return { ...meta, objectUrl, blob };
        }));
        if (!live) return;
        const images = results.map(r => r.value).filter(Boolean);
        if (!images.length) throw new Error();
        show({ id: active, generation, images,
          error: images.length < metas.length ? 'Một số ảnh chưa tải được.' : '' });
        if (!initial.current) choose(generation, images[0]);
        else if (!saved?.selected && images.some(i => i.imageId === initial.current)) {
          choose(generation, images.find(i => i.imageId === initial.current));
        }
        if (generation.artifact.reviewStatus === 'PENDING') timer = setTimeout(() => review(1), 2000);
      } catch {
        if (live) show({ id: active, error: 'Bộ ảnh đã hết hạn hoặc không tải được. Hãy chọn phiên bản khác hoặc thử tải lại.' });
      }
    }
    load();
    return () => {
      live = false;
      clearTimeout(timer);
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [api, active, choose, saved?.selected]);

  const index = sets.versions.findIndex(v => v.id === active);
  return {
    sets, append, reset, selected, restoring, busy, setBusy, index,
    view: view.id === active ? view : {},
    setBackground: background => update(prev => ({ ...prev, background })),
    go: n => update(prev => prev.versions[n] ? { ...prev, active: prev.versions[n].id } : prev),
    choose: image => { setRestoring(false); choose(view.generation, image); },
    dismiss: () => update(prev => ({ ...prev, versions: prev.versions.map(v =>
      v.id === active ? { ...v, dismissed: true } : v) })),
  };
}
