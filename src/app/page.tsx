import MasterDocumentViewer from '@/components/MasterDocumentViewer';
import { loadMasterDocument } from '@/lib/gig-data';

export default function HomePage() {
  const doc = loadMasterDocument();
  return <MasterDocumentViewer initialDoc={doc} />;
}
