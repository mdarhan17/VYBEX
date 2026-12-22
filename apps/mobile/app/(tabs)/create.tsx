import { Redirect } from 'expo-router';
/** The tab opens a sheet, so this screen only matters if someone opens the address directly. */
export default function Create() { return <Redirect href="/" />; }
