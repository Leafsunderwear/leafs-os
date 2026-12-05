import Link from "next/link";
import type { Metadata } from "next";
import { EventForm } from "./event-form";
import { getDepartments, getPeople } from "@/lib/projects";
import { getSession } from "@/lib/session";
import { localDate } from "@/lib/time";

export const metadata: Metadata = { title: "New event" };

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  const session = await getSession();
  const [people, departments] = await Promise.all([getPeople(), getDepartments()]);
  const canCompany = session.access.canAnywhere("calendar.company.write");
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <Link href="/calendar" className="text-sm text-ink-2 hover:text-ink">← Calendar</Link>
        <h1 className="text-[26px] font-semibold tracking-[-0.02em]">New event</h1>
      </div>
      <EventForm
        defaultDate={/^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date! : localDate()}
        people={people.filter((p) => p.id !== session.profile.id)}
        departments={departments}
        myDepartment={session.profile.department_id}
        canCompany={canCompany}
      />
    </div>
  );
}
