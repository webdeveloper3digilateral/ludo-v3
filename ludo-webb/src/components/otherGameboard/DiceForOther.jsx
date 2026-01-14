import { useState, useEffect, useRef } from "react";

const FACES = [
  "dice-six-faces-one.svg",
  "dice-six-faces-two.svg",
  "dice-six-faces-three.svg",
  "dice-six-faces-four.svg",
  "dice-six-faces-five.svg",
  "dice-six-faces-six.svg",
];

const IDLE_FACE = "perspective-dice-six-faces-six.svg";

export default function DiceForOther({ isDiceRolling, diceValue }) {
  const [value, setValue] = useState(null);
  const [rolling, setRolling] = useState(false);
  const raf = useRef(null);

  useEffect(() => {
    // when rolling starts
    if (isDiceRolling) {
      startRolling();
    }
    // when rolling stops, show final value
    else {
      stopRolling();
      setValue(diceValue ?? null);
    }

    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [isDiceRolling, diceValue]);

  const startRolling = () => {
    if (rolling) return;
    setRolling(true);
    const start = performance.now();
    const duration = 300;

    const animate = (t) => {
      const elapsed = t - start;
      const temp = Math.floor(Math.random() * 6) + 1;
      setValue(temp);

      if (elapsed < duration) {
        raf.current = requestAnimationFrame(animate);
      } else {
        cancelAnimationFrame(raf.current);
        setRolling(false);
        setValue(diceValue ?? temp);
      }
    };

    raf.current = requestAnimationFrame(animate);
  };

  const stopRolling = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    setRolling(false);
  };

  return (
    <img
      src={value === null ? IDLE_FACE : FACES[value - 1]}
      alt={`Dice face ${value}`}
      width={30}
      height={30}
      className={`${rolling ? "animate-dice-wobble" : ""}`}
      draggable={false}
    />
  );
}
