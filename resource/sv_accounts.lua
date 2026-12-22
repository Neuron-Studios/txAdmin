if not TX_SERVER_MODE then return end

local accountCache = {}
local cacheLifetime = 5000

local function addCandidate(values, seen, value)
    if type(value) ~= 'string' or value == '' or seen[value] then return end
    seen[value] = true
    values[#values + 1] = value
end

local function getAccountCandidates(src)
    local identifiers = {}
    local hardwareIDs = {}
    local identifierSet = {}
    local hardwareSet = {}
    local sourceString = tostring(src)

    local playerIdentifiers = GetPlayerIdentifiers(sourceString)
    if type(playerIdentifiers) == 'table' then
        for _, identifier in ipairs(playerIdentifiers) do
            addCandidate(identifiers, identifierSet, identifier)
        end
    end

    local playerTokens = GetPlayerTokens(src)
    if type(playerTokens) == 'table' then
        for _, token in ipairs(playerTokens) do
            if type(token) == 'string' and token ~= '' then
                addCandidate(hardwareIDs, hardwareSet, 'hwid:' .. token)
            end
        end
    end

    return identifiers, hardwareIDs
end

local function placeholders(count)
    local result = {}
    for index = 1, count do result[index] = '?' end
    return table.concat(result, ',')
end

local function queryAccount(src)
    if GetResourceState('oxmysql') ~= 'started' then return nil end

    local identifiers, hardwareIDs = getAccountCandidates(src)
    if #identifiers == 0 and #hardwareIDs == 0 then return nil end

    local clauses = {}
    local parameters = {}
    if #identifiers > 0 then
        clauses[#clauses + 1] = '`identifier` IN (' .. placeholders(#identifiers) .. ')'
        for _, identifier in ipairs(identifiers) do parameters[#parameters + 1] = identifier end
    end
    if #hardwareIDs > 0 then
        clauses[#clauses + 1] = '`hardware_id` IN (' .. placeholders(#hardwareIDs) .. ')'
        for _, hardwareID in ipairs(hardwareIDs) do parameters[#parameters + 1] = hardwareID end
    end

    local query = [[
        SELECT `_id`, `name`, `username`, `identifier`, `role`, `donor_role`
        FROM `accounts`
        WHERE ]] .. table.concat(clauses, ' OR ') .. [[
        LIMIT 1
    ]]
    local ok, rows = pcall(function()
        return exports.oxmysql:executeSync(query, parameters)
    end)
    if not ok or type(rows) ~= 'table' or type(rows[1]) ~= 'table' then return nil end

    local row = rows[1]
    local name = row.name
    if type(name) ~= 'string' or name:gsub('%s+', '') == '' then
        name = row.username
    end
    if type(name) ~= 'string' or name:gsub('%s+', '') == '' then name = nil end

    local isDeveloper =
        type(row.role) == 'string' and row.role:lower() == 'developer' or
        type(row.donor_role) == 'string' and row.donor_role:lower() == 'developer'

    return {
        id = row._id,
        name = name,
        identifier = row.identifier,
        isDeveloper = isDeveloper == true,
    }
end

function TxGetFrameworkAccount(src, forceRefresh)
    local sourceID = tonumber(src)
    if not sourceID or sourceID <= 0 then return nil end

    local now = GetGameTimer()
    local cached = accountCache[sourceID]
    if not forceRefresh and cached and cached.expires > now then
        return cached.account
    end

    local account = queryAccount(sourceID)
    accountCache[sourceID] = {
        account = account,
        expires = now + cacheLifetime,
    }
    return account
end

function TxGetFrameworkAccountName(src)
    local account = TxGetFrameworkAccount(src)
    return account and account.name or nil
end

function TxIsFrameworkDeveloper(src)
    local account = TxGetFrameworkAccount(src)
    return account and account.isDeveloper == true or false
end

AddEventHandler('playerDropped', function()
    accountCache[tonumber(source)] = nil
end)
