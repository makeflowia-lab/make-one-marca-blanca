import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { MARCA } from "@/config/marca";

export const metadata = { title: "Entrar" };

export default function Entrar() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="flex w-full max-w-[420px] flex-col items-center gap-6">
        <div className="text-center">
          <p className="font-heading text-[22px] font-semibold uppercase tracking-[0.04em]">Make One</p>
          <p className="eyebrow mt-1">{MARCA.empresa} · uso interno</p>
        </div>
        <SignIn />
        <p className="muted text-center">
          Al continuar aceptas los{" "}
          <Link href="/terminos-y-condiciones" className="link">
            términos y condiciones
          </Link>{" "}
          y el{" "}
          <Link href="/aviso-de-privacidad" className="link">
            aviso de privacidad
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
