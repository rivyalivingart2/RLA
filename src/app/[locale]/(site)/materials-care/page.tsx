import { InfoPage, infoMetadata } from "@/components/site/info-page";

export const generateMetadata = () => infoMetadata("materials-care");

export default function MaterialsCarePage() {
  return <InfoPage slug="materials-care" />;
}
