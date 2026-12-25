import { bad, errorMessage, idFrom, ok, readJson } from "@/lib/api";
import { deleteParty, updateParty } from "@/lib/parties";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  try {
    updateParty("suppliers", id, await readJson(req));
    return ok({ updated: true });
  } catch (err) {
    return bad(errorMessage(err), 404);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = idFrom((await params).id);
  if (!id) return bad("شناسه نامعتبر است.", 404);
  try {
    deleteParty("suppliers", id);
    return ok({ deleted: true });
  } catch (err) {
    return bad(errorMessage(err), 409);
  }
}
