const components = import.meta.glob("./types/*.js", {
  eager: true,
  import: "default",
});

export const nodeComponents = Object.fromEntries(
  Object.entries(components).map(([path, component]) => [
    path.split("/").at(-1).replace(/\.js$/, ""),
    component,
  ]),
);
