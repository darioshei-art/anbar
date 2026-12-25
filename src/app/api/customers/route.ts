import { bad, errorMessage, ok, readJson } from "@/lib/api";
import { createParty, listParties } from "@/lib/parties";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok({ customers: listParties("customers") });
}

export async function POST(req: Request) {
  try {
    return ok(createParty("customers", await readJson(req)), 201);
  } catch (err) {
    return bad(errorMessage(err));
  }
}
