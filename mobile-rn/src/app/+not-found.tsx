import { Redirect } from 'expo-router';

// Removed screens and old links go to the start instead of the developer page.
export default function NotFound() {
  return <Redirect href="/" />;
}
