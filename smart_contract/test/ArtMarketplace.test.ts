import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEther } from "viem";
import { network } from "hardhat";

describe("ArtNFT & ArtMarketplace", async function () {
  const { viem } = await network.create();
  const publicClient = await viem.getPublicClient();

  it("Should mint an artwork NFT with metadata URI", async function () {
    const [owner, artist] = await viem.getWalletClients();

    const artNft = await viem.deployContract("ArtNFT", [owner.account.address]);
    const metadataUri = "ipfs://QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco";

    const hash = await artNft.write.mintArtwork(
      [artist.account.address, metadataUri],
      { account: artist.account }
    );
    await publicClient.waitForTransactionReceipt({ hash });

    const total = await artNft.read.totalSupply();
    assert.equal(total, 1n);

    const nftOwner = await artNft.read.ownerOf([1n]);
    assert.equal(nftOwner.toLowerCase(), artist.account.address.toLowerCase());

    const tokenUri = await artNft.read.tokenURI([1n]);
    assert.equal(tokenUri, metadataUri);
  });

  it("Should list an artwork on marketplace and allow buying with ETH", async function () {
    const [owner, artist, buyer] = await viem.getWalletClients();

    // 1. Deploy contracts
    const artNft = await viem.deployContract("ArtNFT", [owner.account.address]);
    const marketplace = await viem.deployContract("ArtMarketplace", [
      owner.account.address,
      owner.account.address,
    ]);

    // 2. Artist mints an artwork
    const metadataUri = "ipfs://QmArtworkMetadataHash";
    await artNft.write.mintArtwork([artist.account.address, metadataUri], {
      account: artist.account,
    });

    // 3. Artist approves marketplace to transfer NFT
    await artNft.write.approve([marketplace.address, 1n], {
      account: artist.account,
    });

    // 4. Artist lists NFT on marketplace for 1 ETH
    const listingPrice = parseEther("1");
    await marketplace.write.listItem([artNft.address, 1n, listingPrice], {
      account: artist.account,
    });

    const listing = await marketplace.read.getListing([artNft.address, 1n]);
    assert.equal(listing.active, true);
    assert.equal(listing.price, listingPrice);
    assert.equal(listing.seller.toLowerCase(), artist.account.address.toLowerCase());

    // 5. Buyer purchases the artwork
    const buyerInitialBal = await publicClient.getBalance({
      address: buyer.account.address,
    });
    const artistInitialBal = await publicClient.getBalance({
      address: artist.account.address,
    });

    const buyHash = await marketplace.write.buyItem([artNft.address, 1n], {
      account: buyer.account,
      value: parseEther("1.1"), // Gửi dư để test refund
    });
    await publicClient.waitForTransactionReceipt({ hash: buyHash });

    // 6. Verify ownership transferred to buyer
    const newOwner = await artNft.read.ownerOf([1n]);
    assert.equal(newOwner.toLowerCase(), buyer.account.address.toLowerCase());

    // 7. Verify listing is now inactive
    const updatedListing = await marketplace.read.getListing([artNft.address, 1n]);
    assert.equal(updatedListing.active, false);

    // 8. Verify artist received payment (97.5% of 1 ETH = 0.975 ETH)
    const artistNewBal = await publicClient.getBalance({
      address: artist.account.address,
    });
    const expectedProceeds = parseEther("0.975");
    assert.equal(artistNewBal - artistInitialBal, expectedProceeds);
  });

  it("Should allow seller to cancel an active listing", async function () {
    const [owner, artist] = await viem.getWalletClients();

    const artNft = await viem.deployContract("ArtNFT", [owner.account.address]);
    const marketplace = await viem.deployContract("ArtMarketplace", [
      owner.account.address,
      owner.account.address,
    ]);

    await artNft.write.mintArtwork([artist.account.address, "ipfs://QmTest"], {
      account: artist.account,
    });
    await artNft.write.approve([marketplace.address, 1n], {
      account: artist.account,
    });

    await marketplace.write.listItem([artNft.address, 1n, parseEther("0.5")], {
      account: artist.account,
    });

    // Cancel listing
    await marketplace.write.cancelListing([artNft.address, 1n], {
      account: artist.account,
    });

    const listing = await marketplace.read.getListing([artNft.address, 1n]);
    assert.equal(listing.active, false);
  });
});

