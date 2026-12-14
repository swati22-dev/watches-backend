import { SetMetadata } from '@nestjs/common';

export const RAW_RESPONSE = 'raw_response';

/** Skip the success envelope for this handler (health checks, file downloads). */
export const RawResponse = () => SetMetadata(RAW_RESPONSE, true);
