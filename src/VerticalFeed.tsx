import React, {
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useState,
  useImperativeHandle,
  forwardRef,
  useLayoutEffect,
} from 'react';

export interface VideoItem {
  src: string;
  id?: string;
  metadata?: Record<string, unknown>;
  controls?: boolean;
  autoPlay?: boolean;
  muted?: boolean;
  playsInline?: boolean;
  loop?: boolean;
  poster?: string;
  preload?: 'none' | 'metadata' | 'auto';
}

export interface VerticalFeedRef {
  scrollToItem: (index: number, behavior?: ScrollBehavior) => void;
  getCurrentItem: () => number;
}

export interface VerticalFeedProps {
  items: VideoItem[];
  onEndReached?: () => void;
  loadingComponent?: React.ReactNode;
  errorComponent?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onItemVisible?: (item: VideoItem, index: number) => void;
  onItemHidden?: (item: VideoItem, index: number) => void;
  onItemClick?: (item: VideoItem, index: number) => void;
  threshold?: number;
  scrollBehavior?: ScrollBehavior;
  renderItemOverlay?: (item: VideoItem, index: number) => React.ReactNode;
  /** Distance from bottom to trigger onEndReached (default: 100) */
  endReachedThreshold?: number;
  /** Callback when video playback fails */
  onVideoError?: (item: VideoItem, index: number, error: Error) => void;
  /** Callback when current visible item changes */
  onCurrentItemChange?: (index: number) => void;
  /** Default preload strategy for videos (default: 'metadata') */
  defaultPreload?: 'none' | 'metadata' | 'auto';
  /** Returns a stable key for items that may be reordered or prepended */
  getItemKey?: (item: VideoItem, index: number) => React.Key;
}

interface VisibleItem {
  ratio: number;
  video: HTMLVideoElement | null;
}

interface FeedVideoProps extends Pick<
  VerticalFeedProps,
  'loadingComponent' | 'errorComponent' | 'defaultPreload' | 'onVideoError'
> {
  item: VideoItem;
  index: number;
}

const FeedVideo = ({
  item,
  index,
  defaultPreload,
  loadingComponent,
  errorComponent,
  onVideoError,
}: FeedVideoProps) => {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  return (
    <>
      {status === 'loading' ? loadingComponent : null}
      {status === 'error' ? errorComponent : null}
      <video
        data-feed-video=""
        src={item.src}
        muted={item.muted ?? true}
        playsInline={item.playsInline ?? true}
        controls={item.controls ?? false}
        loop={item.loop ?? false}
        poster={item.poster}
        preload={item.preload ?? defaultPreload}
        onLoadedData={() => setStatus('ready')}
        onError={() => {
          setStatus('error');
          onVideoError?.(item, index, new Error(`Failed to load video: ${item.src}`));
        }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: status === 'error' && errorComponent ? 'none' : 'block',
        }}
      />
    </>
  );
};

const getFeedVideo = (element: Element) =>
  element.querySelector<HTMLVideoElement>(':scope > video[data-feed-video]');

const shouldHandleEvent = (event: React.SyntheticEvent): boolean => {
  const { currentTarget, target } = event;
  if (event.defaultPrevented || !(target instanceof Element) || !currentTarget.contains(target)) {
    return false;
  }

  const control = target.closest(`
    button, a, input, textarea, select, label, summary, video[controls], audio[controls],
    [contenteditable]:not([contenteditable="false"]),
    [role="button"], [role="slider"], [role="link"], [role="textbox"], [role="checkbox"],
    [role="radio"], [role="switch"], [role="tab"], [role="listbox"], [role="combobox"],
    [role="option"], [role="menuitem"]
  `);
  return !currentTarget.contains(control);
};

export const VerticalFeed = forwardRef<VerticalFeedRef, VerticalFeedProps>(
  (
    {
      items,
      onEndReached,
      loadingComponent,
      errorComponent,
      className,
      style,
      onItemVisible,
      onItemHidden,
      onItemClick,
      threshold = 0.75,
      scrollBehavior = 'smooth',
      renderItemOverlay,
      endReachedThreshold = 100,
      onVideoError,
      onCurrentItemChange,
      defaultPreload = 'metadata',
      getItemKey,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const currentIndexRef = useRef(0);
    const hasCurrentItemRef = useRef(false);
    const endReachedCalledRef = useRef(false);
    const activeEntriesRef = useRef(new Map<Element, VisibleItem>());
    const itemsRef = useRef(items);

    const onItemVisibleRef = useRef(onItemVisible);
    const onItemHiddenRef = useRef(onItemHidden);
    const onVideoErrorRef = useRef(onVideoError);
    const onCurrentItemChangeRef = useRef(onCurrentItemChange);

    useLayoutEffect(() => {
      onItemVisibleRef.current = onItemVisible;
      onItemHiddenRef.current = onItemHidden;
      onVideoErrorRef.current = onVideoError;
      onCurrentItemChangeRef.current = onCurrentItemChange;
      itemsRef.current = items;
    });

    const { itemKeys, observerKey } = useMemo(() => {
      const itemKeys = items.map((item, index) => {
        const key = getItemKey?.(item, index) ?? item.id ?? index;
        return `${typeof key}:${key}`;
      });
      const observerKey = JSON.stringify(items.map((item, index) => [itemKeys[index], item.src]));
      return { itemKeys, observerKey };
    }, [items, getItemKey]);

    useEffect(() => {
      if (items.length === 0) {
        currentIndexRef.current = 0;
        hasCurrentItemRef.current = false;
      } else if (currentIndexRef.current >= items.length) {
        currentIndexRef.current = items.length - 1;
        hasCurrentItemRef.current = false;
      }
    }, [items.length]);

    useEffect(() => {
      endReachedCalledRef.current = false;
    }, [items.length]);

    useImperativeHandle(
      ref,
      () => ({
        scrollToItem: (index: number, behavior: ScrollBehavior = scrollBehavior) => {
          const container = containerRef.current;
          if (!container || index < 0 || index >= items.length) return;
          const targetElement = container.children[index];
          if (targetElement) {
            const containerRect = container.getBoundingClientRect();
            const targetRect = targetElement.getBoundingClientRect();
            container.scrollTo({
              top: container.scrollTop + targetRect.top - containerRect.top,
              behavior,
            });
          }
        },
        getCurrentItem: () => currentIndexRef.current,
      }),
      [scrollBehavior, items.length]
    );

    useEffect(() => {
      const activeEntries = activeEntriesRef.current;
      return () => {
        activeEntries.forEach(({ video }) => video?.pause());
        activeEntries.clear();
      };
    }, []);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const activeEntries = activeEntriesRef.current;
      activeEntries.forEach(({ video }, element) => {
        if (element.parentElement !== container || video?.parentElement !== element) {
          video?.pause();
          activeEntries.delete(element);
        }
      });

      const visibilityThreshold = threshold === 0 ? Number.EPSILON : threshold;
      let disconnected = false;
      const observer = new IntersectionObserver(
        entries => {
          if (disconnected) return;
          entries.forEach(entry => {
            const indexAttribute = entry.target.getAttribute('data-index');
            if (indexAttribute === null) return;

            const index = Number.parseInt(indexAttribute, 10);
            const item = itemsRef.current[index];
            if (!item || Number.isNaN(index)) return;

            const intersectionRatio = entry.intersectionRatio ?? (entry.isIntersecting ? 1 : 0);
            const isVisible = entry.isIntersecting && intersectionRatio >= visibilityThreshold;
            const active = activeEntries.get(entry.target);
            const video = getFeedVideo(entry.target);

            if (!isVisible) {
              activeEntries.delete(entry.target);
              video?.pause();
              if (active) onItemHiddenRef.current?.(item, index);
              return;
            }

            if (active) {
              active.ratio = intersectionRatio;
              return;
            }

            const visible = { ratio: intersectionRatio, video };
            activeEntries.set(entry.target, visible);
            if (video && item.autoPlay !== false) {
              video.play().catch(error => {
                if (activeEntries.get(entry.target) !== visible) return;
                if (onVideoErrorRef.current) {
                  onVideoErrorRef.current(item, index, error);
                } else {
                  console.error('Error playing video:', error);
                }
              });
            }
            onItemVisibleRef.current?.(item, index);
          });

          let nextIndex: number | null = null;
          let highestRatio = -1;

          activeEntries.forEach(({ ratio }, element) => {
            const indexAttribute = element.getAttribute('data-index');
            if (indexAttribute === null || ratio <= highestRatio) return;

            const index = Number.parseInt(indexAttribute, 10);
            if (!Number.isNaN(index) && itemsRef.current[index]) {
              nextIndex = index;
              highestRatio = ratio;
            }
          });

          if (
            nextIndex !== null &&
            (!hasCurrentItemRef.current || currentIndexRef.current !== nextIndex)
          ) {
            currentIndexRef.current = nextIndex;
            hasCurrentItemRef.current = true;
            onCurrentItemChangeRef.current?.(nextIndex);
          }
        },
        {
          root: container,
          threshold: visibilityThreshold,
        }
      );

      Array.from(container.children).forEach(element => observer.observe(element));

      return () => {
        disconnected = true;
        observer.disconnect();
      };
    }, [observerKey, threshold]);

    const handleScroll = useCallback(() => {
      if (!containerRef.current || !onEndReached) return;
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
      const isNearEnd = scrollTop + clientHeight >= scrollHeight - endReachedThreshold;

      if (isNearEnd && !endReachedCalledRef.current) {
        endReachedCalledRef.current = true;
        onEndReached();
      } else if (!isNearEnd) {
        endReachedCalledRef.current = false;
      }
    }, [onEndReached, endReachedThreshold]);

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent) => {
        if (!containerRef.current || !shouldHandleEvent(e)) return;

        const { scrollTop, clientHeight, scrollHeight } = containerRef.current;
        const scrollAmount = clientHeight;

        switch (e.key) {
          case ' ': {
            e.preventDefault();
            const currentElement = containerRef.current.children[currentIndexRef.current];
            const video = currentElement && getFeedVideo(currentElement);
            if (video) {
              if (video.paused) {
                const currentIndex = currentIndexRef.current;
                const item = itemsRef.current[currentIndex];
                video.play().catch(error => {
                  if (item) onVideoErrorRef.current?.(item, currentIndex, error);
                });
              } else {
                video.pause();
              }
            }
            break;
          }
          case 'ArrowDown':
            e.preventDefault();
            containerRef.current.scrollTo?.({
              top: scrollTop + scrollAmount,
              behavior: scrollBehavior,
            });
            break;
          case 'ArrowUp':
            e.preventDefault();
            containerRef.current.scrollTo?.({
              top: scrollTop - scrollAmount,
              behavior: scrollBehavior,
            });
            break;
          case 'Home':
            e.preventDefault();
            containerRef.current.scrollTo?.({
              top: 0,
              behavior: scrollBehavior,
            });
            break;
          case 'End':
            e.preventDefault();
            containerRef.current.scrollTo?.({
              top: scrollHeight,
              behavior: scrollBehavior,
            });
            break;
        }
      },
      [scrollBehavior]
    );

    const mediaElements = useMemo(
      () =>
        items.map((item, index) => (
          <div
            key={itemKeys[index]}
            data-index={index}
            onClick={event => {
              if (onItemClick && shouldHandleEvent(event)) onItemClick(item, index);
            }}
            onKeyDown={event => {
              if (
                onItemClick &&
                event.key === 'Enter' &&
                event.target === event.currentTarget &&
                !event.defaultPrevented
              ) {
                event.preventDefault();
                event.stopPropagation();
                onItemClick(item, index);
              }
            }}
            tabIndex={onItemClick ? 0 : undefined}
            style={{
              height: '100%',
              scrollSnapAlign: 'start',
              position: 'relative',
              cursor: onItemClick ? 'pointer' : 'default',
            }}
            role="article"
            aria-label={`Video ${index + 1}`}
            aria-posinset={index + 1}
            aria-setsize={items.length}
          >
            <FeedVideo
              key={item.src}
              item={item}
              index={index}
              loadingComponent={loadingComponent}
              errorComponent={errorComponent}
              defaultPreload={defaultPreload}
              onVideoError={onVideoError}
            />
            {renderItemOverlay && renderItemOverlay(item, index)}
          </div>
        )),
      [
        items,
        itemKeys,
        loadingComponent,
        errorComponent,
        defaultPreload,
        onVideoError,
        onItemClick,
        renderItemOverlay,
      ]
    );

    return (
      <div
        ref={containerRef}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="feed"
        aria-label="Vertical video feed"
        className={className}
        style={{
          height: '100vh',
          overflowY: 'scroll',
          overscrollBehaviorY: 'contain',
          scrollSnapType: 'y mandatory',
          ...style,
        }}
      >
        {mediaElements}
      </div>
    );
  }
);

VerticalFeed.displayName = 'VerticalFeed';
