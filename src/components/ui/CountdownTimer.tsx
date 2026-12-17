"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface CountdownTimerProps {
  targetDate: string; // YYYY-MM-DD
  startTime: string | null;
}

interface TimeParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function computeTargetTimestamp(targetDate: string, startTime: string | null): number {
  // Parse HH:MM if provided (e.g. "18:30 IST"), default 00:00:00 IST (+05:30)
  let timePart = "00:00:00";
  if (startTime) {
    const match = startTime.match(/(\d{1,2}):(\d{2})/);
    if (match) {
      const hh = match[1].padStart(2, "0");
      const mm = match[2].padStart(2, "0");
      timePart = `${hh}:${mm}:00`;
    }
  }
  const iso = `${targetDate}T${timePart}+05:30`;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? Date.parse(`${targetDate}T00:00:00+05:30`) : parsed;
}

function getTimeLeft(targetMs: number): TimeParts {
  const diff = targetMs - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, expired: false };
}

export function CountdownTimer({ targetDate, startTime }: CountdownTimerProps) {
  const targetMs = computeTargetTimestamp(targetDate, startTime);
  const [time, setTime] = useState<TimeParts>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    expired: false,
  });

  useEffect(() => {
    setTime(getTimeLeft(targetMs));
    const timer = setInterval(() => {
      setTime(getTimeLeft(targetMs));
    }, 1000);
    return () => clearInterval(timer);
  }, [targetMs]);

  const boxes = [
    { label: "DAYS", value: time.days },
    { label: "HOURS", value: time.hours },
    { label: "MINS", value: time.minutes },
    { label: "SECS", value: time.seconds },
  ];

  return (
    <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
      {boxes.map((box) => (
        <motion.div
          key={box.label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel flex flex-col items-center justify-center rounded-xl px-2 py-3 sm:px-5 sm:py-4"
        >
          <span className="font-mono-code text-2xl font-bold tracking-tight text-white sm:text-4xl">
            {String(box.value).padStart(2, "0")}
          </span>
          <span className="mt-1 text-[10px] font-semibold tracking-[0.22em] text-sky-400">
            {box.label}
          </span>
        </motion.div>
      ))}
    </div>
  );
}
