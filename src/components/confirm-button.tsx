"use client";
import type { ComponentProps } from "react";

/** A submit button that asks first. */
export function ConfirmButton({ message, ...p }: ComponentProps<"button"> & { message: string }) {
  return <button {...p} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }} />;
}
