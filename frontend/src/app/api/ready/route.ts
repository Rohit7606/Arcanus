import { NextRequest } from "next/server";
import { forward } from "@/lib/gateway";
export const GET = (req: NextRequest) => forward(req, "ready");
