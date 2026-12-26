import { NextRequest } from "next/server";
import { forward } from "@/lib/gateway";
export const GET = (req: NextRequest) => forward(req, "session");
export const POST = (req: NextRequest) => forward(req, "session");
export const DELETE = (req: NextRequest) => forward(req, "session");
