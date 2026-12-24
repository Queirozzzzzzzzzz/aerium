export interface Debounced {
  (): void;
  /** Runs a pending call right away. */
  flush(): void;
  cancel(): void;
}

export function debounce(fn: () => void, delay: number): Debounced {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const run = () => {
    cancel();
    fn();
  };
  const debounced = () => {
    cancel();
    timer = setTimeout(run, delay);
  };
  return Object.assign(debounced, {
    cancel,
    flush: () => {
      if (timer !== undefined) run();
    },
  });
}
