import "@fontsource-variable/outfit";
import "./globals.css";
export const metadata = {
  title: "Arcanus · Prompt firewall",
  description: "Review prompt decisions by policy layer.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
