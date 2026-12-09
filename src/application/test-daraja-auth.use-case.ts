import type { DarajaGateway } from "../ports/daraja.port";

export class TestDarajaAuthUseCase {
    constructor(private readonly daraja: DarajaGateway) {}

    async execute(): Promise<void> {
        await this.daraja.getAccessToken();
    }
}
