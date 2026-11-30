/** @param shot The real editor screenshot. @returns A callback controlling its six-second demo cycle. */
export function createDemo(shot: HTMLElement) {
  const word = shot.querySelector<HTMLElement>(".demo-word")!;
  let timer: number;
  let playing = false;

  /** @returns Nothing. Starts a highlight, then retypes the selected word. */
  function cycle() {
    shot.classList.add("demo-active");
    let letters = 0;
    /** @returns Nothing. Advances one letter before holding the completed edit. */
    function typeLetter() {
      word.textContent = "edge".slice(0, ++letters);
      timer = window.setTimeout(letters < 4 ? typeLetter : rest, letters < 4 ? 120 : 1600);
    }
    timer = window.setTimeout(typeLetter, 650);
  }

  /** @returns Nothing. Resets the screenshot between demonstrations. */
  function rest() {
    word.textContent = "";
    shot.classList.remove("demo-active");
    timer = window.setTimeout(cycle, 3390);
  }

  /** @param visible Whether the flat screenshot is visible in an active tab. @returns Nothing. */
  return function setPlaying(visible: boolean) {
    if (visible === playing) return;
    playing = visible;
    clearTimeout(timer);
    if (playing) cycle();
    else {
      word.textContent = "";
      shot.classList.remove("demo-active");
    }
  };
}
