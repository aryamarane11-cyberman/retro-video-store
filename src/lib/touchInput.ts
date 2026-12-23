"use client";

/**
 * Mutable frame-rate bridge between TouchControlsOverlay and FirstPersonRig
 * so thumb joystick updates never cause React re-renders inside useFrame.
 */
export const touchInputBridge = {
  moveX: 0,
  moveY: 0,
  sprint: false,
  reset() {
    this.moveX = 0;
    this.moveY = 0;
    this.sprint = false;
  },
};
