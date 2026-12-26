import { NextRequest } from "next/server";
import { forward } from "@/lib/gateway";
export const POST = (req: NextRequest) => forward(req, "firewall/evaluate");
