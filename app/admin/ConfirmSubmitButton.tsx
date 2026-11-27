"use client";

import type { ComponentProps } from "react";

type ConfirmSubmitButtonProps = Omit<
  ComponentProps<"button">,
  "type" | "onClick"
> & {
  confirmMessage: string;
};

export default function ConfirmSubmitButton({
  confirmMessage,
  ...buttonProps
}: ConfirmSubmitButtonProps) {
  return (
    <button
      {...buttonProps}
      type="submit"
      onClick={(event) => {
        if (!window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
    />
  );
}
