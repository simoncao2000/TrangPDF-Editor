// Safari can ignore the viewport scale limit, including on sheets outside the viewer.
for (const name of ["gesturestart", "gesturechange"]) {
  document.addEventListener(name, (event) => event.preventDefault(), { passive: false });
}
document.addEventListener(
  "touchstart",
  (event) => {
    if (event.touches.length > 1) event.preventDefault();
  },
  { passive: false },
);
