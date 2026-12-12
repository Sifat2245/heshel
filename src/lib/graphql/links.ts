import { ApolloLink, HttpLink } from '@apollo/client';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { ErrorLink } from '@apollo/client/link/error';
import { API_BASE_URL } from '../env';

export const GRAPHQL_URI = `${API_BASE_URL}/graphql`;

export const httpLink = new HttpLink({
  uri: GRAPHQL_URI,
  credentials: 'include', // Ensures Better Auth session cookies are transmitted
});

export const errorLink = new ErrorLink(({ error }) => {
  if (CombinedGraphQLErrors.is(error)) {
    error.errors.forEach(({ message, locations, path, extensions }) => {
      console.warn(
        `[GraphQL error]: Message: ${message}, Location: ${JSON.stringify(locations)}, Path: ${JSON.stringify(path)}, Code: ${extensions?.code}`
      );
    });
  } else {
    console.error(`[GraphQL Network error]: ${error.message}`);
  }
});

export const appLink = ApolloLink.from([errorLink, httpLink]);

