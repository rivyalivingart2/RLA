import { InfoPage, infoMetadata } from "@/components/site/info-page";

export const generateMetadata = () => infoMetadata("process");

export default function ProcessPage() {
  return <InfoPage slug="process" />;
}
