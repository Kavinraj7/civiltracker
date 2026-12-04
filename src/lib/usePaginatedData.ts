'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { PaginatedCollectionName, useData } from '@/lib/dataContext';

interface UsePaginatedDataOptions<T extends { id: string }> {
  items: T[];
  isSearchActive?: boolean;
  collectionName?: PaginatedCollectionName;
  orderByField?: string;
  whereEquals?: Array<{ field: string; value: string }>;
  useRemotePagination?: boolean;
  pageSize?: number;
  resetKey?: string | number;
}

export function usePaginatedData<T extends { id: string }>({
  items,
  isSearchActive = false,
  collectionName,
  orderByField = 'createdAt',
  whereEquals,
  useRemotePagination = false,
  pageSize = 10,
  resetKey = '',
}: UsePaginatedDataOptions<T>) {
  const { fetchCollectionPage, isFirebaseActive } = useData();

  const [currentPage, setCurrentPage] = useState(1);
  const [remoteItems, setRemoteItems] = useState<T[] | null>(null);
  const [remoteTotal, setRemoteTotal] = useState<number>(items.length);
  const [loading, setLoading] = useState(false);

  // Store end-cursor docs keyed by page number so Page 1->2->3 Next/Prev fetches 10 at a time
  const cursorsRef = useRef<Record<number, any>>({});
  const whereSignature = JSON.stringify(whereEquals || []);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Reset to page 1 when filters/search/context change
  useEffect(() => {
    setCurrentPage(1);
    cursorsRef.current = {};
    setRemoteItems(null);
  }, [resetKey, isSearchActive, collectionName, whereSignature, useRemotePagination]);

  const totalPages = Math.max(1, Math.ceil((useRemotePagination && !isSearchActive && isFirebaseActive ? Math.max(remoteTotal, items.length) : items.length) / pageSize));

  // Clamp page if items were deleted
  useEffect(() => {
    if (!isSearchActive && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages, isSearchActive]);

  const itemsSignature = useMemo(() => {
    return `${items.length}:${items[0]?.id || ''}:${items[items.length - 1]?.id || ''}`;
  }, [items]);

  // Fetch current page from Firestore (strictly 10 at a time) when remote pagination is enabled
  useEffect(() => {
    if (isSearchActive || !useRemotePagination || !collectionName || !isFirebaseActive) {
      setRemoteItems(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    const loadPage = async () => {
      setLoading(true);
      try {
        // Ensure cursor for (currentPage - 1) exists (step 10 at a time if user jumped ahead)
        let cursor = currentPage === 1 ? null : cursorsRef.current[currentPage - 1] || null;
        if (currentPage > 1 && !cursor) {
          let stepCursor = cursorsRef.current[1] || null;
          let stepPage = stepCursor ? 2 : 1;
          while (stepPage < currentPage) {
            const prevStep = await fetchCollectionPage<T>({
              collectionName,
              pageSize,
              cursor: stepPage === 1 ? null : cursorsRef.current[stepPage - 1] || null,
              orderByField,
              whereEquals,
              fallbackItems: itemsRef.current,
              page: stepPage,
            });
            if (cancelled) return;
            cursorsRef.current[stepPage] = prevStep.lastDoc;
            stepPage++;
          }
          cursor = cursorsRef.current[currentPage - 1] || null;
        }

        const res = await fetchCollectionPage<T>({
          collectionName,
          pageSize,
          cursor,
          orderByField,
          whereEquals,
          fallbackItems: itemsRef.current,
          page: currentPage,
        });

        if (cancelled) return;
        cursorsRef.current[currentPage] = res.lastDoc;
        setRemoteItems(res.items);
        setRemoteTotal(res.totalCount);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadPage();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentPage,
    isSearchActive,
    useRemotePagination,
    collectionName,
    orderByField,
    whereSignature,
    pageSize,
    isFirebaseActive,
    itemsSignature,
  ]);

  const paginatedItems = useMemo(() => {
    // Search API bypasses 10-item pagination limit
    if (isSearchActive) {
      return items;
    }

    if (useRemotePagination && isFirebaseActive && remoteItems) {
      // Reconcile latest in-memory edits & instant deletions onto fetched remote page docs
      const itemMap = new Map(items.map((item) => [item.id, item]));
      return remoteItems
        .filter((r) => items.length === 0 || itemMap.has(r.id))
        .map((r) => itemMap.get(r.id) || r);
    }

    const startIdx = (currentPage - 1) * pageSize;
    return items.slice(startIdx, startIdx + pageSize);
  }, [isSearchActive, items, useRemotePagination, isFirebaseActive, remoteItems, currentPage, pageSize]);

  const totalItems = isSearchActive
    ? items.length
    : useRemotePagination && isFirebaseActive
      ? Math.max(remoteTotal, items.length)
      : items.length;

  return {
    paginatedItems,
    currentPage,
    setCurrentPage,
    totalItems,
    pageSize,
    loading,
    showPagination: !isSearchActive && totalItems > pageSize,
  };
}
