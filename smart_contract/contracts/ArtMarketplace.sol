// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title ArtMarketplace
 * @dev Hợp đồng sàn giao dịch tranh/ảnh nghệ thuật NFT.
 * Quản lý niêm yết (listing), hủy niêm yết (cancel), mua bán (buy) và trích hoa hồng nền tảng.
 */
contract ArtMarketplace is ReentrancyGuard, Ownable {
    // Phí sàn tính theo basis points: 250 = 2.5%, 500 = 5%
    uint256 public feePercent = 250; 
    uint256 public constant MAX_FEE_PERCENT = 1000; // Tối đa 10%
    address payable public feeRecipient;

    struct Listing {
        address seller;
        address nftAddress;
        uint256 tokenId;
        uint256 price;
        bool active;
    }

    // nftAddress => tokenId => Listing
    mapping(address => mapping(uint256 => Listing)) public listings;

    // Các sự kiện đồng bộ với Backend Event Listener
    event ItemListed(
        address indexed seller,
        address indexed nftAddress,
        uint256 indexed tokenId,
        uint256 price
    );

    event ItemCanceled(
        address indexed seller,
        address indexed nftAddress,
        uint256 indexed tokenId
    );

    event ItemSold(
        address indexed buyer,
        address indexed seller,
        address indexed nftAddress,
        uint256 tokenId,
        uint256 price
    );

    event ListingPriceUpdated(
        address indexed seller,
        address indexed nftAddress,
        uint256 indexed tokenId,
        uint256 newPrice
    );

    event FeePercentUpdated(uint256 newFeePercent);
    event FeeRecipientUpdated(address indexed newRecipient);

    constructor(address initialOwner, address payable _feeRecipient) 
        Ownable(initialOwner) 
    {
        require(_feeRecipient != address(0), "Fee recipient cannot be zero address");
        feeRecipient = _feeRecipient;
    }

    /**
     * @notice Niêm yết tác phẩm lên sàn
     * @param nftAddress Địa chỉ hợp đồng NFT (ArtNFT)
     * @param tokenId ID tác phẩm
     * @param price Giá bán bằng wei (Sepolia ETH)
     */
    function listItem(
        address nftAddress,
        uint256 tokenId,
        uint256 price
    ) external {
        require(price > 0, "Price must be greater than zero");
        IERC721 nft = IERC721(nftAddress);

        require(nft.ownerOf(tokenId) == msg.sender, "Caller is not the owner of this NFT");
        require(
            nft.getApproved(tokenId) == address(this) || nft.isApprovedForAll(msg.sender, address(this)),
            "Marketplace is not approved to transfer this NFT"
        );
        // Replacing a stale listing also lets the current owner relist after
        // approval was revoked and later granted again.

        listings[nftAddress][tokenId] = Listing({
            seller: msg.sender,
            nftAddress: nftAddress,
            tokenId: tokenId,
            price: price,
            active: true
        });

        emit ItemListed(msg.sender, nftAddress, tokenId, price);
    }

    /**
     * @notice Hủy niêm yết tác phẩm khỏi sàn
     */
    function cancelListing(address nftAddress, uint256 tokenId) external {
        Listing storage listing = listings[nftAddress][tokenId];
        require(listing.active, "Listing is not active");
        require(
            listing.seller == msg.sender || msg.sender == owner(),
            "Only seller or marketplace owner can cancel listing"
        );

        listing.active = false;
        emit ItemCanceled(listing.seller, nftAddress, tokenId);
    }

    /**
     * @notice Cập nhật giá bán của tác phẩm đã niêm yết
     */
    function updateListingPrice(
        address nftAddress,
        uint256 tokenId,
        uint256 newPrice
    ) external {
        require(newPrice > 0, "Price must be greater than zero");
        Listing storage listing = listings[nftAddress][tokenId];
        require(listing.active, "Listing is not active");
        require(listing.seller == msg.sender, "Only seller can update price");

        listing.price = newPrice;
        emit ListingPriceUpdated(msg.sender, nftAddress, tokenId, newPrice);
    }

    /**
     * @notice Mua tác phẩm nghệ thuật bằng Sepolia ETH
     */
    function buyItem(address nftAddress, uint256 tokenId) 
        external 
        payable 
        nonReentrant 
    {
        Listing storage listing = listings[nftAddress][tokenId];
        require(listing.active, "Listing is not active");
        require(msg.value >= listing.price, "Insufficient ETH sent");
        require(msg.sender != listing.seller, "Seller cannot buy their own item");
        require(IERC721(nftAddress).ownerOf(tokenId) == listing.seller, "Seller no longer owns NFT");
        require(IERC721(nftAddress).getApproved(tokenId) == address(this) || IERC721(nftAddress).isApprovedForAll(listing.seller, address(this)), "Marketplace approval revoked");

        uint256 price = listing.price;
        address seller = listing.seller;

        // Vô hiệu hóa listing trước khi chuyển tiền / chuyển NFT (chống reentrancy)
        listing.active = false;

        // Tính phí hoa hồng nền tảng
        uint256 fee = (price * feePercent) / 10000;
        uint256 sellerProceeds = price - fee;

        // Chuyển phí cho nền tảng
        if (fee > 0 && feeRecipient != address(0)) {
            (bool feeSuccess, ) = feeRecipient.call{value: fee}("");
            require(feeSuccess, "Transfer of platform fee failed");
        }

        // Chuyển doanh thu bán tranh cho nghệ sĩ
        (bool sellerSuccess, ) = payable(seller).call{value: sellerProceeds}("");
        require(sellerSuccess, "Transfer to seller failed");

        // Hoàn lại tiền thừa cho người mua nếu họ gửi dư
        if (msg.value > price) {
            uint256 excess = msg.value - price;
            (bool refundSuccess, ) = payable(msg.sender).call{value: excess}("");
            require(refundSuccess, "Refund of excess ETH failed");
        }

        // Chuyển quyền sở hữu NFT từ người bán sang người mua
        IERC721(nftAddress).safeTransferFrom(seller, msg.sender, tokenId);

        emit ItemSold(msg.sender, seller, nftAddress, tokenId, price);
    }

    /**
     * @notice Lấy thông tin niêm yết
     */
    function getListing(address nftAddress, uint256 tokenId) 
        external 
        view 
        returns (Listing memory) 
    {
        Listing memory listing = listings[nftAddress][tokenId];
        if (listing.active) {
            IERC721 nft = IERC721(nftAddress);
            if (nft.ownerOf(tokenId) != listing.seller ||
                (nft.getApproved(tokenId) != address(this) && !nft.isApprovedForAll(listing.seller, address(this)))) {
                listing.active = false;
            }
        }
        return listing;
    }

    // ================= Quản trị =================

    function setFeePercent(uint256 newFeePercent) external onlyOwner {
        require(newFeePercent <= MAX_FEE_PERCENT, "Fee exceeds maximum allowed");
        feePercent = newFeePercent;
        emit FeePercentUpdated(newFeePercent);
    }

    function setFeeRecipient(address payable newRecipient) external onlyOwner {
        require(newRecipient != address(0), "Recipient cannot be zero address");
        feeRecipient = newRecipient;
        emit FeeRecipientUpdated(newRecipient);
    }
}
