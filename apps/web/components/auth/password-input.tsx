"use client";
import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/primitives";

/** Password field with a show/hide toggle and a Caps Lock hint. Drop-in for <Input type="password" />. */
export const PasswordInput = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">>(({ className, onKeyUp, onBlur, ...p }, ref) => {
  const [show, setShow] = React.useState(false);
  const [caps, setCaps] = React.useState(false);
  return (
    <div>
      <div className="relative">
        <Input ref={ref} type={show ? "text" : "password"} className={`h-12 pr-12 ${className ?? ""}`}
          onKeyUp={(e) => { setCaps(e.getModifierState("CapsLock")); onKeyUp?.(e); }} onBlur={(e) => { setCaps(false); onBlur?.(e); }} {...p} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:text-cocoa">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {caps && <p className="mt-1.5 text-[12px] text-amber-700">Caps Lock is on.</p>}
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";
