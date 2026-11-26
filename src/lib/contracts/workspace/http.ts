import { NextResponse } from "next/server";
import { WorkspaceError } from "./service";
export const workspaceHeaders = { "Cache-Control": "private, no-store" };
export function workspaceError(error: unknown) {
  if (error instanceof WorkspaceError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status, headers: workspaceHeaders },
    );
  if (error instanceof Error && error.message === "BEAT_DELIVERY_MISSING")
    return NextResponse.json(
      { error: "Сначала прикрепите ссылку или ZIP к биту." },
      { status: 409, headers: workspaceHeaders },
    );
  console.error(
    "[contract-workspace]",
    error instanceof Error ? error.name : "UnknownError",
  );
  return NextResponse.json(
    {
      error:
        "Не удалось выполнить действие. Обновите данные и повторите попытку.",
    },
    { status: 503, headers: workspaceHeaders },
  );
}
