import { useSignIn } from "@clerk/clerk-react";
import { Button } from "./ui/button";

const SignInOAuthButtons = () => {
	const { signIn, isLoaded } = useSignIn();

	if (!isLoaded) {
		return null;
	}

	const signInWithGoogle = () => {
		signIn.authenticateWithRedirect({
			strategy: "oauth_google",
			redirectUrl: "/sso-callback",
			redirectUrlComplete: "/auth-callback",
		});
	};

	return (
		<Button onClick={signInWithGoogle} variant={"secondary"} className='text-white border-zinc-200 h-10 px-2 sm:px-4'>
			<img src='/google.png' alt='Google' className='size-5' />
			<span className="hidden sm:inline">Sign in with Google</span><span className="sm:hidden">Sign in</span>
		</Button>
	);
};
export default SignInOAuthButtons;
