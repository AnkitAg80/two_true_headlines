const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3v.1",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  paper: "M5 19V3h17v16q0 2-2 2H4q-2 0-2-2V7h3m4 0h9m-9 4h3v5H9zm6 0h3m-3 5h3",
  stack: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  ticket: "M2 5h20v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6zM15 5v2m0 4v2m0 4v2M6 12h5",
  flask: "M8 2h8m-6 0v7L3 19q-1 3 2 3h14q3 0 2-3L14 9V2M7 14q3-2 5 0t5 0",
  close: "M5 5l14 14M19 5 5 19",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
