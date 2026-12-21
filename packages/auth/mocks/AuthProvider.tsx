import React from 'react';

interface CreateAuthProviderMockProps {
  isSignout?: boolean;
  isLoading?: boolean;
  isSessionUnverified?: boolean;
}

type AuthProviderMockProps = {
  [K in keyof CreateAuthProviderMockProps]-?: NonNullable<
    CreateAuthProviderMockProps[K]
  >;
};

export const createAuthProviderMock = ({
  isSignout = false,
  isLoading = false,
  isSessionUnverified = false,
}: CreateAuthProviderMockProps) => {
  return ({
    children,
  }: {
    children: (
      state: AuthProviderMockProps & {
        isSessionUnverified: boolean;
        retrySessionRestore: () => Promise<void>;
      },
    ) => React.ReactNode;
  }) => {
    return (
      <>
        {children({
          isSignout,
          isLoading,
          isSessionUnverified,
          retrySessionRestore: async () => {},
        })}
      </>
    );
  };
};
