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

  it("Pays the configured fee recipient and seller exactly once", async function () {
    const [deployer, artist, buyer, feeRecipient] = await viem.getWalletClients();
    const nft = await viem.deployContract("ArtNFT", [deployer.account.address]);
    const market = await viem.deployContract("ArtMarketplace", [deployer.account.address, feeRecipient.account.address]);
    await nft.write.mintArtwork([artist.account.address, "ipfs://test"], { account: artist.account });
    await nft.write.approve([market.address, 1n], { account: artist.account });
    await market.write.listItem([nft.address, 1n, parseEther("1")], { account: artist.account });
    const sellerBefore = await publicClient.getBalance({ address: artist.account.address });
    const feeBefore = await publicClient.getBalance({ address: feeRecipient.account.address });
    const hash = await market.write.buyItem([nft.address, 1n], { account: buyer.account, value: parseEther("1") });
    await publicClient.waitForTransactionReceipt({ hash });
    assert.equal((await publicClient.getBalance({ address: artist.account.address })) - sellerBefore, parseEther("0.975"));
    assert.equal((await publicClient.getBalance({ address: feeRecipient.account.address })) - feeBefore, parseEther("0.025"));
    await assert.rejects(() => market.write.buyItem([nft.address, 1n], { account: buyer.account, value: parseEther("1") }));
  });

  it("Updates listing price and rejects underpayment or self purchase", async function () {
    const [deployer, artist, buyer] = await viem.getWalletClients();
    const nft = await viem.deployContract("ArtNFT", [deployer.account.address]);
    const market = await viem.deployContract("ArtMarketplace", [deployer.account.address, deployer.account.address]);
    await nft.write.mintArtwork([artist.account.address, "ipfs://test"], { account: artist.account });
    await nft.write.approve([market.address, 1n], { account: artist.account });
    await market.write.listItem([nft.address, 1n, parseEther("1")], { account: artist.account });
    await market.write.updateListingPrice([nft.address, 1n, parseEther("2")], { account: artist.account });
    assert.equal((await market.read.getListing([nft.address, 1n])).price, parseEther("2"));
    await assert.rejects(() => market.write.buyItem([nft.address, 1n], { account: buyer.account, value: parseEther("1") }));
    await assert.rejects(() => market.write.buyItem([nft.address, 1n], { account: artist.account, value: parseEther("2") }));
    assert.equal((await market.read.getListing([nft.address, 1n])).active, true);
  });

  it("Does not transfer ETH when a listed NFT has left the seller wallet", async function () {
    const [deployer, artist, buyer, recipient] = await viem.getWalletClients();
    const nft = await viem.deployContract("ArtNFT", [deployer.account.address]);
    const market = await viem.deployContract("ArtMarketplace", [deployer.account.address, deployer.account.address]);
    await nft.write.mintArtwork([artist.account.address, "ipfs://test"], { account: artist.account });
    await nft.write.approve([market.address, 1n], { account: artist.account });
    await market.write.listItem([nft.address, 1n, parseEther("1")], { account: artist.account });
    await nft.write.transferFrom([artist.account.address, recipient.account.address, 1n], { account: artist.account });
    assert.equal((await market.read.getListing([nft.address, 1n])).active, false);
    const sellerBefore = await publicClient.getBalance({ address: artist.account.address });
    await assert.rejects(() => market.write.buyItem([nft.address, 1n], { account: buyer.account, value: parseEther("1") }));
    assert.equal((await nft.read.ownerOf([1n])).toLowerCase(), recipient.account.address.toLowerCase());
    assert.equal(await publicClient.getBalance({ address: artist.account.address }), sellerBefore);
    await nft.write.approve([market.address, 1n], { account: recipient.account });
    await market.write.listItem([nft.address, 1n, parseEther("2")], { account: recipient.account });
    const relisted = await market.read.getListing([nft.address, 1n]);
    assert.equal(relisted.active, true);
    assert.equal(relisted.seller.toLowerCase(), recipient.account.address.toLowerCase());
  });

  it("Shows a listing as inactive when marketplace approval is revoked", async function () {
    const [deployer, artist, buyer] = await viem.getWalletClients();
    const nft = await viem.deployContract("ArtNFT", [deployer.account.address]);
    const market = await viem.deployContract("ArtMarketplace", [deployer.account.address, deployer.account.address]);
    await nft.write.mintArtwork([artist.account.address, "ipfs://test"], { account: artist.account });
    await nft.write.approve([market.address, 1n], { account: artist.account });
    await market.write.listItem([nft.address, 1n, parseEther("1")], { account: artist.account });
    await nft.write.approve([deployer.account.address, 1n], { account: artist.account });
    assert.equal((await market.read.getListing([nft.address, 1n])).active, false);
    await assert.rejects(() => market.write.buyItem([nft.address, 1n], { account: buyer.account, value: parseEther("1") }));
    await nft.write.approve([market.address, 1n], { account: artist.account });
    await market.write.listItem([nft.address, 1n, parseEther("2")], { account: artist.account });
    assert.equal((await market.read.getListing([nft.address, 1n])).price, parseEther("2"));
  });
});

