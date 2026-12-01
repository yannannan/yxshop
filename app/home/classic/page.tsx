import HomePage, { generateMetadata as homeMetadata, type HomeSearchParams } from '../../page';
type Props = { searchParams?: Promise<HomeSearchParams> };
async function previewParams(props: Props) { return { ...(await props.searchParams), homeVersion: 'classic' }; }
export async function generateMetadata(props: Props) { return homeMetadata({ searchParams: previewParams(props) }); }
export default async function ClassicHomepage(props: Props) { return HomePage({ searchParams: previewParams(props) }); }
