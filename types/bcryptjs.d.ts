declare module 'bcryptjs' {
  const bcrypt: {
    hash(data: string, saltOrRounds: string | number): Promise<string>;
    compare(data: string, encrypted: string): Promise<boolean>;
    genSalt(rounds?: number): Promise<string>;
    /** The cost factor a hash was produced with, read from the hash itself. */
    getRounds(encrypted: string): number;
  };
  export default bcrypt;
  export const hash: typeof bcrypt.hash;
  export const compare: typeof bcrypt.compare;
  export const genSalt: typeof bcrypt.genSalt;
  export const getRounds: typeof bcrypt.getRounds;
}
