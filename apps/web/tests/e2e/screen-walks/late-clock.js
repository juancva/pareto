(() => {
  const TWO_HOURS_MS = 7_200_000;
  const real = Date.now;
  if (location.pathname === "/update-password") Date.now = () => real() + TWO_HOURS_MS;
})();
