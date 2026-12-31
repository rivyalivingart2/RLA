import { InfoPage, infoMetadata } from "@/components/site/info-page";

export const generateMetadata = () => infoMetadata("about");

export default function AboutPage() {
  return <InfoPage slug="about" />;
}
