import { useEffect } from 'react';

const STYLE_ID = 'calvin-no-native-image-drag';

/**
 * **Why a player could not be picked up on the web demo — owner-reported.**
 *
 * **Owner:** *"sometimes when I click and try to move a player I get the can't do this circle with
 * cross in the middle symbol… this happens quite often"* and *"I can't pick up a player and move
 * them, I have to select them first before moving."*
 *
 * **Both are one browser behaviour.** Every `<img>` is natively draggable. Pressing on a player's
 * jersey starts the browser's own drag-and-drop, which paints the `no-drop` cursor over the page
 * and — the part that actually breaks the editor — **takes the pointer stream away from Gesture
 * Handler before the pan can activate.** Tapping still worked, because a tap never gets far enough
 * to start a drag, which is exactly why selecting first looked like the only way to move anybody.
 *
 * **A rule rather than a prop on each image**, because the fix must hold for every image inside a
 * draggable surface — jerseys, crests, avatars — including ones not written yet. Nothing in this
 * app ever wants a native image drag.
 *
 * `user-select` is included for the same press: a slow press on a marker was also selecting the
 * text around it.
 */
export function NoNativeImageDrag() {
  useEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = 'img{-webkit-user-drag:none;user-drag:none;}';
    document.head.appendChild(style);
  }, []);
  return null;
}
