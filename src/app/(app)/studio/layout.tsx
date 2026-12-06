import "./studio.css";
import { StudioNav } from "./studio-nav";

export const metadata = { title: { template: "%s · AI Studio", default: "AI Studio" } };

/** AI Studio: generate and edit LEAFS images, ads and banners with AI, inside LEAFS OS. */
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="studio studio-bleed flex flex-col gap-6">
      <StudioNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
