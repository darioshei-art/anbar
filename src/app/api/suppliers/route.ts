import { bad, errorMessage, ok, readJson } from "@/lib/api";
import { createParty, listParties } from "@/lib/parties";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok({ suppliers: listParties("suppliers") });
}

export async function POST(req: Request) {
  try {
    return ok(createParty("suppliers", await readJson(req)), 201);
  } catch (err) {
    return bad(errorMessage(err));
  }
}
