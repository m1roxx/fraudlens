import { useLocation, useNavigate, useParams } from 'react-router';

import { routes } from '@/shared/config';

import { CallDetailPanel } from './CallDetailPanel';

/** The nested route of an open call. Closing it keeps the filters of the list, which are in the query string. */
export function CallDetailPage() {
  const { callId = '' } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  return <CallDetailPanel key={callId} callId={callId} onClose={() => navigate({ pathname: routes.calls, search })} />;
}
