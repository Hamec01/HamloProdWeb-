"use client";
import { useRef, useState } from "react";
import s from "./workspace.module.css";
export function SignaturePad({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    drawing = useRef(false);
  const [error, setError] = useState("");
  function position(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * 500) / rect.width,
      y: ((e.clientY - rect.top) * 140) / rect.height,
    };
  }
  return (
    <div className={s.wide}>
      <p className={s.muted}>
        Подпись покупателя необязательна. Загрузи полученное изображение или дай
        покупателю нарисовать её здесь.
      </p>
      <input
        aria-label="Загрузить подпись покупателя"
        type="file"
        accept="image/png,image/jpeg"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 500000) {
            setError("Подпись должна быть меньше 500 КБ");
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            onChange(String(reader.result));
            setError("");
          };
          reader.readAsDataURL(file);
        }}
      />
      <canvas
        ref={canvas}
        width={500}
        height={140}
        className={s.signature}
        aria-label="Нарисовать подпись покупателя"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const ctx = canvas.current!.getContext("2d")!;
          const p = position(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvas.current!.getContext("2d")!;
          const p = position(e);
          ctx.lineWidth = 2;
          ctx.lineCap = "round";
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
          onChange(canvas.current!.toDataURL("image/png"));
        }}
        onPointerCancel={() => {
          drawing.current = false;
        }}
      />
      <button
        type="button"
        onClick={() => {
          canvas.current?.getContext("2d")?.clearRect(0, 0, 500, 140);
          onChange("");
        }}
      >
        Очистить подпись
      </button>
      {value ? (
        <p className={s.muted}>
          Подпись прикреплена. Видна в предпросмотре договора.
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}
