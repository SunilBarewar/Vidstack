import { Link, type LinkProps } from "react-router";
import { buttonClasses, type ButtonVariant } from "@/components/ui/buttonStyles";

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

/** A link that looks like a `Button`. Use it to go to another page; use `Button` to do something. */
export function ButtonLink({
  variant = "primary",
  fullWidth = false,
  className = "",
  ...props
}: ButtonLinkProps) {
  return <Link className={buttonClasses({ variant, fullWidth, className })} {...props} />;
}
