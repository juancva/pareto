(() => {
  const real = window.matchMedia;
  const broken = function () {
    throw new Error("forced failure in the root layout");
  };
  window.matchMedia = broken;
  window.walkRepair = () => {
    window.matchMedia = real;
    return true;
  };
})();
