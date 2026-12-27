import MasterDocumentViewer from '@/components/MasterDocumentViewer';
import { loadMasterDocument } from '@/lib/gig-data';

export default async function HomePage() {
  const doc = await loadMasterDocument();
  return <MasterDocumentViewer initialDoc={doc} />;
}
