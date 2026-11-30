import type { Metadata } from "next";
import { PageHero } from "@/components/ui/PageHero";
import { RegistrationForm } from "@/components/pages/RegistrationForm";
import { site } from "@/content/site";
import { MailLink } from "@/components/ui/MailLink";
import { EmailText } from "@/components/ui/EmailText";
import { keep } from "@/lib/keep";

export const metadata: Metadata = { title: "Register", description: "Register for IIC 2027: enter your details, see your fee and go to the payment link for your category." };

export default function RegisterPage() {
  return (
    <>
      <PageHero
        title="Register for IIC 2027"
        emphasis="IIC 2027"
        crumbs={[{ label: "Registration", href: "/registration/" }, { label: "Register" }]}
        intro={keep("Fill in your details to see your fee and the payment link for your category.")}
      />
      <section className="wrap pb-[clamp(56px,7vw,110px)]">
        <RegistrationForm />
      </section>
      <section className="wrap pb-[clamp(64px,8vw,130px)]">
        <p className="text-muted">Questions about registration? Write to <MailLink to={site.email} subject="IIC 2027: Registration" className="text-ink underline decoration-brand decoration-2 underline-offset-4"><EmailText email={site.email} /></MailLink>.</p>
      </section>
    </>
  );
}
