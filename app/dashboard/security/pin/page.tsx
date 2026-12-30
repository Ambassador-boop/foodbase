import { redirect } from 'next/navigation';
import { dashHref } from '@/lib/links';
export default function PinPage() { redirect(dashHref('/security')); }
